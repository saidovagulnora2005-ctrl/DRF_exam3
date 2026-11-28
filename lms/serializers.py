from .models import *
from rest_framework import serializers


class CategorySerialzier(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = '__all__'


class CourseSerialzier(serializers.ModelSerializer):
    class Meta:
        model = Course
        fields = '__all__'
        read_only_fields = ['creator', 'status']


class ResourseSerialzier(serializers.ModelSerializer):
    class Meta:
        model = Resourse
        fields = '__all__'


class ReviewSerialzier(serializers.ModelSerializer):
    class Meta:
        model = Review
        fields = '__all__'


class PurchaseSerializer(serializers.Serializer):
    course_title = serializers.CharField()